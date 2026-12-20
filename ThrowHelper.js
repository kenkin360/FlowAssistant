var ThrowHelper=Function.extend(Function, function () {
	var _=this(ThrowHelper);
	ThrowHelper=_[ThrowHelper];

	function ThrowHelper() {
		_['base'].apply(this, arguments);
	}

	ThrowHelper.Throw=function (message, target) {
		let error=message instanceof Error?message:new Error(message);
		if (null!=target) {
			ThrowHelper.Report(error, undefined, undefined, target);
		}
		throw error;
	};

	ThrowHelper.Report=function (error, description, subject, target=Debugger.Default) {
		target.Report(error, description, subject);
	};
});
