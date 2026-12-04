var ThrowHelper=Function.extend(Function, function () {
	var _=this(ThrowHelper);
	ThrowHelper=_[ThrowHelper];

	function ThrowHelper() {
		_['base'].apply(this, arguments);
	}

	ThrowHelper.Throw=function (message) {
		let error=new Error(message);
		console.error(error);
		throw error;
	};
});
