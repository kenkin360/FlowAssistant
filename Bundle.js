import './Function.extend.js';
import { Resource } from './Resource.js';

var Bundle=Function.extend(Function, function () {
	var _=this(Bundle);
	Bundle=_[Bundle];

	function Bundle() {
		_['base'].apply(this, arguments);
	}

	Bundle.Load=async function (onProgress) {
		let loaded={};
		let total=Bundle.Config.length;
		let completed=0;
		for (let i=total; i-->0; ) {
			let [key, url, readyMember]=Bundle.Config[i];
			let progress={Key: key, File: url.split(/[?#]/)[0].split('/').pop(), Completed: completed, Total: total, Value: null, Error: null};
			onProgress?.(progress);
			try {
				let value=await new Resource.Module(key, url, readyMember);
				loaded[key]=value;
				completed++;
				onProgress?.({...progress, Completed: completed, Value: value});
			}
			catch (error) {
				onProgress?.({...progress, Error: error});
				if (typeof ThrowHelper==='undefined') {
					throw error;
				}
				ThrowHelper.Throw(error);
			}
		}
		return loaded;
	};

	Bundle.SourceUrl=function (path) {
		return `https://esm.sh/gh/kenkin360/FlowAssistant/${path}?raw`;
	};

	Bundle.Config=[
		['Workspace', Bundle.SourceUrl('views/Workspace.js')]
		, ['ExecuteScript', Bundle.SourceUrl('extensions/ExecuteScript.js')]
		, ['ViewBase', Bundle.SourceUrl('views/ViewBase.js')]
		, ['DisplayText', Bundle.SourceUrl('DisplayText.js')]
		, ['Conversation', Bundle.SourceUrl('Conversation.js')]
		, ['HtmlNode', 'https://esm.sh/gh/kenkin360/FlowerX/HtmlNode.js?raw']
		, ['Modal', 'https://esm.sh/gh/kenkin360/FlowerX/Modal.js?raw']
		, ['ImageService', Bundle.SourceUrl('ImageService.js')]
		, ['VideoService', Bundle.SourceUrl('VideoService.js')]
		, ['Message', Bundle.SourceUrl('models/Message.js')]
		, ['Media', Bundle.SourceUrl('models/Media.js')]
		, ['Modules', Bundle.SourceUrl('Modules.js')]
		, ['ImageGenerationRequest', Bundle.SourceUrl('models/ImageGenerationRequest.js')]
		, ['Assistant2', Bundle.SourceUrl('Assistant2.js')]
		, ['CognitiveMemo', Bundle.SourceUrl('CognitiveMemo.js')]
		, ['Assistant', Bundle.SourceUrl('Assistant.js')]
		, ['Participant', Bundle.SourceUrl('Participant.js')]
		, ['Dimensions', Bundle.SourceUrl('models/Dimensions.js')]
		, ['cv', 'https://esm.sh/gh/TechStark/opencv-js/dist/opencv.js?raw', 'Mat']
		, ['SourceHelper', Bundle.SourceUrl('SourceHelper.js')]
		, ['ThrowHelper', Bundle.SourceUrl('ThrowHelper.js')]
		, ['Diagnostics', Bundle.SourceUrl('views/Diagnostics.js')]
	];
});

export { Bundle };
